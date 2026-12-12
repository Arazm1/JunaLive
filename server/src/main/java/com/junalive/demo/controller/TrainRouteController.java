package com.junalive.demo.controller;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.junalive.demo.dto.route.TrainRouteDTO;
import com.junalive.demo.service.TrainRouteService;

@RestController
@RequestMapping("/api/v1/my/route-map")
public class TrainRouteController {

    private final TrainRouteService service;

    public TrainRouteController(TrainRouteService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('GUARD','ADMIN')")
    public List<TrainRouteDTO> myRoutes(Authentication authentication) {
        return service.getMyRoutes(authentication.getName());
    }
}